package org.spoodi.trashbox

import android.content.Intent
import android.content.SharedPreferences
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

class MainActivity : AppCompatActivity() {
    private lateinit var prefs: SharedPreferences

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = getSharedPreferences("game_state", MODE_PRIVATE)

        val gameList = findViewById<RecyclerView>(R.id.gameList)
        gameList.layoutManager = LinearLayoutManager(this)

        val trashBoxGames = listOf(
            GameItem("Fishing", "fishing.html", Category.TRASHBOX),
            GameItem("Root Bear", "bearroot.html", Category.TRASHBOX),
            GameItem("Voidblazers", "spaceshooter.html", Category.TRASHBOX),
            GameItem("Tooth Empire", "toothempire.html", Category.TRASHBOX),
            GameItem("Unolatro", "unolatro.html", Category.TRASHBOX)
        )

        val nintendoBoxGames = listOf(
            GameItem("Tobu Tobu Girl", "tobudx.gb", Category.NINTENDOBOX)
        )

        val allGames = trashBoxGames + nintendoBoxGames
        allGames.forEach { game ->
            val key = "${game.category}_${game.fileName}"
            val savedState = prefs.getString(key, State.NEW.name)
            game.state = State.valueOf(savedState ?: State.NEW.name)
        }

        val items = mutableListOf<Any>()
        items.add("TrashBox")
        items.addAll(trashBoxGames)
        items.add("NintendoBox")
        items.addAll(nintendoBoxGames)

        val adapter = GameListAdapter(items) { item ->
            val key = "${item.category}_${item.fileName}"
            prefs.edit().putString(key, State.PLAYED.name).apply()
            val intent = Intent(this, GameActivity::class.java)
            intent.putExtra("gameFile", item.fileName)
            intent.putExtra("category", item.category.name)
            startActivity(intent)
        }
        gameList.adapter = adapter
    }
}