package org.spoodi.trashbox

import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val gameList = findViewById<RecyclerView>(R.id.gameList)
        gameList.layoutManager = LinearLayoutManager(this)

        val games = listOf(
            GameItem("Fishing", "fishing.html"),
            GameItem("Root Bear", "bearroot.html"),
            GameItem("Voidblazers", "spaceshooter.html"),
            GameItem("Tooth Empire", "toothempire.html")
        )

        val adapter = GameListAdapter(games) { item ->
            val intent = Intent(this, GameActivity::class.java)
            intent.putExtra("gameFile", item.fileName)
            startActivity(intent)
        }
        gameList.adapter = adapter
    }
}